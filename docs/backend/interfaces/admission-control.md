# Admission control

The front router protects a site under load by classifying catalogue requests as free, light or heavy, queueing heavy reads without a time limit and refusing excess reads with 429.

## What admission control limits

### What a visitor notices

With `ADMISSION_ENABLED` true, the front router decides for each POST to one of the fourteen fixed catalogue API paths whether to serve, queue or refuse it. A GET, a document, a static asset, an unknown path, a POST outside that set and a feedback submission pass without a catalogue limit.

A failed check answers 429, and a heavy read that finds no free slot waits in its queue while the queue has room. A [worker process](/docs/reference/glossary.md#administration) applies no admission rule of its own.

### How a read is charged

Admission expresses a read's cost in core-seconds. The front router charges a heavy read that cost against its cookie's budget. The limits therefore bound both the reads a cookie starts and the cost charged for them. The charge is fixed when the front router admits the read, and the read's CPU use after admission does not change it.

Each read's cost comes from its own source:

- A recommendation, next-courses or prerequisite coverage read is priced from the configured curve.
- A search that includes inactive courses carries the fixed search charge.
- A prerequisite graph is charged the elapsed seconds recorded for an earlier build.

### What the cookie does

The example `config/admission.toml` sets `ADMISSION_ENABLED` to `true`. On a copy that uses the example file, every read on the fourteen catalogue API paths has an admission class. The front router sets the `tce_anon` cookie on every catalogue API request it admits or refuses after the body read. With admission enabled, one anonymous cookie identifies a browser, and the limits follow that cookie.

A body refused at `WEB_REQUEST_BODY_MAX_BYTES` and a client that disconnects inside that bounded read are answered before the cookie channel exists, so that refusal carries no cookie. The two feedback paths set the same cookie on a feedback definition read and on an accepted or quota-refused submission. A site, media-type or declared-length refusal answers before an identity exists.

### When the switch is off

With `ADMISSION_ENABLED` false, the front router builds no admission state, reads no core count, starts no sampler and takes no catalogue ticket. Every read is forwarded to the least busy worker process. The two feedback paths keep their own allowance and cookie.

### The workers and the policy

A site with admission enabled needs at least two worker processes. The global heavy slots cap at one fewer than `WEB_WORKERS`, and at least one worker process carries no heavy work.

The front router takes the whole policy when it starts, so a changed key reaches a site when the web server restarts. Its admission counters and tickets live in process memory. Its [graph cost cache](/docs/reference/glossary.md#administration) holds the measured graph costs of the dataset identity it resolved. A replacement front router starts with empty admission state and an empty graph cost cache.

A dataset read uses the serving dataset. The front router appends one request record for every HTTP request, refused or served.

## The three admission classes

A read's [admission class](/docs/reference/glossary.md#administration) follows its route and its request body. A prerequisite graph also follows the cost recorded for an earlier build. Every browser follows the same rules.

| Class | Reads | What applies |
|---|---|---|
| Free | `POST /api/features` and `POST /api/course-summaries` | Nothing. A free read takes no token, enters no queue and is counted against no limit. |
| Light | `POST /api/search` without inactive courses, `POST /api/module-search`, `POST /api/recommended-modules`, `POST /api/catalogue`, `POST /api/catalogue/filters`, `POST /api/plan-keys`, `POST /api/comparison`, `POST /api/study-structure`, a recommendation, next-courses or prerequisite coverage read below its heavy basis, and a graph read that is unmeasured or below the heavy cutoff | One token from the cookie's light bucket and one place in its light concurrency. |
| Heavy | A search that includes inactive courses, a recommendation, next-courses or prerequisite coverage read at or above its heavy basis, and a graph read with a recorded cost at or above `ADMISSION_GRAPH_HEAVY_SECONDS` | The cookie's heavy budget, then a global heavy slot through the queue. |

The heavy class follows the request shape alone, except for a prerequisite graph.

- `POST /api/search` is heavy unless the body sets `include_inactive` to false. An absent flag reads inactive courses, which is the request model's default, so a search without the flag is heavy.
- A recommendation, next-courses or prerequisite coverage read is heavy from its heavy basis size upward. The read takes the active-only scope unless the body sets `active_only` to false. Only an explicit false selects the scope that includes inactive courses.
- `POST /api/recommended-modules` is light at every basis, because its cost is one comparison of the basis vector with the stored module vectors.
- `POST /api/prerequisites` is heavy only when an earlier build with the same cache field cost at least `ADMISSION_GRAPH_HEAVY_SECONDS`. A graph's first read is light, and a following read of the same field at or above the cutoff is heavy.

A [graph cost cache](/docs/reference/glossary.md#administration) field holds the target string the request sends and the three toggles. An official code and the canonical identity of the same course therefore hold separate entries. Requests that share a target string and flags share the recorded cost whatever their course sets. The front router holds the one store of those costs in process memory.

A build is recorded when the request's target string is the root's canonical identity in the report or an exact official code of the root course. Each of those spellings is its own cache field and is measured on its own.

A request that sends any other spelling is served and its graph resolved. Its field holds no recorded cost, so every read of that field is light. The browser sends the canonical identity its course data holds, so its builds are recorded.

A recorded cost belongs to the serving dataset identity, and a build recorded under another identity clears the cache. [Admission policy arithmetic](/docs/backend/interfaces/admission-policy.md#the-cost-curves) states the cost a graph read carries, and [Web routes](/docs/backend/interfaces/web-routes.md#the-route-modules) lists the prerequisite route and its adapter.

The basis size of a recommendation or next-courses read is the number of distinct nonblank identifier strings in the basis the read uses.

A `custom` basis uses the custom courses. A `selected` basis uses the selected courses, or the completed courses when the selected list is empty. Every other basis uses the completed courses.

A body that is not a JSON object takes the request defaults. An unparseable search body is therefore priced as a search that includes inactive courses.

The example sets these cutoffs and charges:

| Read or setting | Scope or value | Cutoff or cost |
|---|---|---|
| Recommendation | Active only | 150 courses |
| Recommendation | Includes inactive courses | 106 courses |
| Next courses | Active only | 317 courses |
| Next courses | Includes inactive courses | 121 courses |
| Prerequisite graph | Heavy cutoff | 1.0 second |
| Search that includes inactive courses | Fixed cost | 0.22689 core-seconds |

A recommendation or next-courses read is charged the cost its scope's two-segment curve gives for its basis size. [Admission policy arithmetic](/docs/backend/interfaces/admission-policy.md#the-cost-curves) states the curves.

The diagram follows one API request through its class, its checks, its placement and its record.

![One API request takes the free, light or heavy class. A free read passes straight to a worker process, a light read takes the light limits, and a heavy read takes the cookie's heavy budget and then a global slot from a first-in-first-out queue. A failed check answers 429, an admitted heavy read runs on a worker process that carries no other heavy read, and every HTTP request ends in one request record.](/docs/diagrams/admission-control.svg)

A free read passes to a worker process without a check. A light read takes the light limits, and a heavy read takes the cookie's heavy budget and then a global slot from the queue. A read that fails a check answers 429 without reaching a worker process.

An admitted heavy read is placed on a worker process that carries no other heavy read. The front router appends one request record for every HTTP request.

## The anonymous cookie

With admission enabled, one anonymous cookie identifies a browser. The front router sets `tce_anon` to 32 lowercase hexadecimal characters on the response to every request under `/api/` that it admits or refuses after the body read. The cookie carries these attributes:

- `Max-Age`, set to `ADMISSION_COOKIE_MAX_AGE_SECONDS` (2592000 seconds, or 30 days, in the example)
- `Path=/`
- `HttpOnly`
- `Secure`
- `SameSite=Lax`

A refused read carries the same header as a served one. A body refused at `WEB_REQUEST_BODY_MAX_BYTES` and a client that disconnects inside that bounded read are answered before that response channel exists, so that refusal carries none.

A request whose cookie is absent or malformed receives a freshly minted value, and the front router limits that value like any other. The limits follow the cookie, so a client that presents a fresh cookie with every request starts each budget full. The shared heavy slots and the queue still cap the heavy reads the site runs and holds at once.

A cookie's light and heavy counters become eligible for removal once the identity has been idle for `ADMISSION_IDENTITY_TTL_SECONDS` (3600 seconds in the example). The identity must also hold no light read, no heavy ticket and no place in the queue.

The front router calls `expire` after each once-a-second sample. The walk starts at the front of the last-used order and stops at the first identity whose idle time is below the lifetime. An expired identity that holds a ticket is passed over at the front and is dropped on the first call after its ticket is released. [Admission policy arithmetic](/docs/backend/interfaces/admission-policy.md#the-policy-arithmetic) describes the expiry walk.

## The feedback submission allowance

The two feedback paths take no light or heavy token. The front router limits the submission attempts of a rolling hour to `FEEDBACK_BROWSER_SUBMISSIONS_PER_HOUR` per browser (5 in the example) and `FEEDBACK_SITE_SUBMISSIONS_PER_HOUR` for the whole site (30 in the example). The feedback definition read spends no allowance.

The front router charges a `POST` submission after the exact-site, `application/json` and declared-length checks and before the body is read. An invalid body, or one with no declared length that grows past the size limit, therefore spends it. A declared length above the limit does not.

A refusal answers 429 with `{"detail": "Feedback request refused"}`, `Cache-Control: no-store` and a ceiling-rounded `Retry-After` for the greater of the browser and site waits. [Web routes](/docs/backend/interfaces/web-routes.md#the-route-modules) describes the two feedback handlers.

The allowance is built whatever `ADMISSION_ENABLED` says, and it reuses the same `tce_anon` cookie. A fresh cookie gets a fresh browser allowance, so a client that discards cookies resets its own count. The site allowance caps every browser together.

The deque holds only the monotonic timestamps and opaque identity keys of the rolling hour. It expires them on the next admission and is lost when the front router process is replaced.

## The light limits

One cookie holds a bucket of `ADMISSION_LIGHT_BURST` tokens (20 in the example) and refills it at `ADMISSION_LIGHT_OPERATIONS_PER_MINUTE` (120 operations a minute at the headroom line in the example). Every light read takes one token. The burst is the bucket's capacity and holds its configured value in every regime.

The same cookie may run `ADMISSION_LIGHT_CONCURRENCY` light reads at once (eight at the headroom line in the example). The refill rate and the concurrency scale by one load factor. The factor is one at the headroom line and `ADMISSION_LIGHT_LOAD_FLOOR` at saturation (0.25 in the example), and the concurrency is floored at one. At saturation the example therefore serves 30 light operations a minute and two at once.

A light read that finds the cookie's concurrency in use or its balance below one token answers 429.

## The heavy budget

One cookie holds a heavy bucket whose capacity is the current budget. The capacity is `ADMISSION_HEAVY_BUDGET_CORE_SECONDS` at the headroom line (120 core-seconds in the example) and `ADMISSION_HEAVY_BUDGET_SATURATED_CORE_SECONDS` at saturation (40 in the example). Between the two lines the budget falls linearly. The bucket refills over `ADMISSION_WINDOW_SECONDS` (60 seconds in the example) at the budget divided by the window.

A heavy read is charged its cost. A read whose cost is above the budget is charged the whole budget, so it passes while the bucket is full and fails once the balance has fallen below the budget. A read whose charge the balance cannot cover answers 429 at once. A read that is refused at the queue cap gets its charge back.

The bucket arithmetic behind those outcomes is stated in [Admission policy arithmetic](/docs/backend/interfaces/admission-policy.md#the-policy-arithmetic).

In the example configuration at headroom, a browser's heavy bucket holds 120 core-seconds and refills at 2 core-seconds a second over its 60-second window. A search that includes inactive courses costs 0.22689 core-seconds, so a full bucket covers 528 such searches before the next refill.

## The load score

The front router combines three terms into one load score over a window of `ADMISSION_LOAD_WINDOW_SECONDS` seconds (60 in the example). The terms are the whole host's CPU utilization, the light reads admitted in the window and the heavy reads admitted or running in it. `ADMISSION_SCORE_CPU_WEIGHT`, `ADMISSION_SCORE_LIGHT_WEIGHT` and `ADMISSION_SCORE_HEAVY_WEIGHT` set the three weights (1.0, 0.012 and 0.004 in the example).

The CPU utilization is the host's busy CPU core-seconds over the window divided by the window length and the host's core count. It covers every process on the host, including work outside this site. The front router samples the host CPU once a second, and every admission reads the values the last sample stored.

A light admission and a heavy start count for one window. A heavy read whose start leaves the window while it runs counts once until it ends. A queued read, a refused read and a read canceled before it starts count nothing.

A sample that cannot read the host CPU logs one error and treats the site as unloaded. The CPU utilization, the score, the counts and the regime fall to their unloaded values. The front router holds the activity timestamps, so the next good sample counts the activity already admitted and stores no outage interval.

## The load regimes

The front router derives one load position from the score and a saturation latch. A score at or above `ADMISSION_SCORE_SATURATION` sets the latch. A latched site is saturated until the score falls below `ADMISSION_SCORE_RELEASE`, so a score below the saturation line can be saturated. A score below the release line clears the latch, and the site then takes the regime the score names.

A score at or below `ADMISSION_SCORE_HEADROOM` is headroom. A score above it and below the saturation line is middle unless the latch holds the site at saturation.

While the site is saturated, every limit reads a load position of 1. Otherwise the position is 0 at or below the headroom line and the score's own position between the two lines. The light limits and the heavy budget move with that position. The table gives the regimes and the bounds the example configuration produces.

| Regime | Score | Light rate and concurrency | Heavy budget | Heavy slots | Queue cap |
|---|---|---|---|---|---|
| Headroom | at or below 0.60 | 120 a minute and 8 at once | 120 core-seconds | 3 (`ADMISSION_HEAVY_SLOTS`, capped at one fewer than `WEB_WORKERS`) | 64 waiting reads |
| Middle | above 0.60 and below 1.05, unless the latch holds | falls linearly | falls linearly from 120 to 40 core-seconds | falls from three to two | 32 waiting reads |
| Saturated | at or above 1.05, then held until the score falls below 0.90 | `ADMISSION_LIGHT_LOAD_FLOOR` of the headroom values, 30 a minute and 2 at once | 40 core-seconds | one | 16 waiting reads |

The example sets `ADMISSION_SCORE_HEADROOM` to 0.60, `ADMISSION_SCORE_SATURATION` to 1.05, `ADMISSION_SCORE_RELEASE` to 0.90 and `ADMISSION_LIGHT_LOAD_FLOOR` to 0.25.

## The heavy slots and the queue

The global heavy slots are `ADMISSION_HEAVY_SLOTS` at the headroom line and fall to one at saturation. The count is capped at one fewer than `WEB_WORKERS` and floored at one.

The example's four worker processes therefore cap the count at three. Three slots apply while the load position is below one half, two apply from one half up to saturation, and one applies at saturation. An admitted heavy read holds its slot until its response body ends.

A heavy read that finds no free slot joins a first-in-first-out queue and waits without a time limit. A read joins the queue while it holds fewer waiting reads than the regime's cap. The cap is `ADMISSION_HEAVY_QUEUE_HEADROOM_LIMIT` at headroom, `ADMISSION_HEAVY_QUEUE_MIDDLE_LIMIT` in the middle regime and `ADMISSION_HEAVY_QUEUE_SATURATED_LIMIT` at saturation. A waiting read holds its place when the cap drops, and a read that finds the queue at its cap answers 429 at once.

## Placement on a worker process

The front router places an admitted heavy read on a worker process that carries no other heavy read, and it picks the least busy such process, with the lowest index on a tie. A light read goes to the least busy worker process, which may carry a heavy read.

A read holds its worker process until its response body ends. The router opens one connection per forwarded read and reuses none. A failed connection to a worker process ends the request with status 500, and the read is not retried or moved to another process.

## Refusals

| Refusal | When it happens |
|---|---|
| Light concurrency | The cookie already runs the current concurrency of light reads. |
| Light balance | The cookie's light balance is below one token. |
| Heavy balance | The charge is more than the cookie's heavy balance. |
| Queue cap | The queue already holds the current cap of waiting heavy reads. |

Every refusal answers status 429 with the body `{"detail": "Too much traffic"}` and `Retry-After` set to `ADMISSION_RETRY_AFTER_SECONDS` (5 seconds in the example). The response carries the anonymous cookie. A refused read reaches no worker process and counts nothing in the load score. The feedback allowance has its own fixed refusal body and its own computed delay, stated above.

## The usage record of a refused read

The front router appends one [request record](/docs/backend/interfaces/front-router.md#the-request-usage-record) for every HTTP request it answers, so a refusal adds a record with status 429 and the read's fixed route label. The record holds the start hour, the route label, the status and the duration, and no cookie, identity, body or query.

[Administration commands](/docs/backend/interfaces/administration-commands.md#the-request-usage-report) states the usage report that counts those records and gives each route's request count with its mean and exact nearest-rank p95 and p99 durations. A refusal adds its own duration to that distribution, so it can raise or lower the mean and either percentile. Its 429 status appears in the record alone.

## Settings that move the bounds

Every admission key lives in `config/admission.toml`. `WEB_WORKERS` in `config/web.toml` caps the heavy slots, so a site with admission enabled needs at least two worker processes.

[Subsystem keys](/docs/backend/configuration.md#subsystem-keys) lists the keys and gives each one's effect and the value the example file sets:

- the serving switch
- the counter lifetimes
- the load-score window and weights
- the three score lines
- the light rate, burst and concurrency
- the heavy budgets, slots and queue caps
- the four heavy basis cutoffs and the graph cutoff
- the fixed inactive-search cost and the two cost curves

[Admission policy arithmetic](/docs/backend/interfaces/admission-policy.md) states the arithmetic behind the bounds, the curves and the refund a refusal makes.
