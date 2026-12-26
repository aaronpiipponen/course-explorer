# Serving load method

This page states how the serving capacity levels and the per-operation cost matrix were built, driven and measured.

Both measurements read one versioned workload and one machine configuration. The capacity levels drive the workload through a load client against a disposable stack. The cost matrix sends the workload's request bodies one at a time against a fresh supervisor. The cost metric, the component boundaries and the memory record that the serving pages share are stated on [Runtime, storage and serving experiments](/docs/experiments/runtime-storage-and-serving/README.md).

The capacity results are in [Serving capacity](/docs/experiments/runtime-storage-and-serving/serving-capacity.md) for the October ladder and [Serving capacity with module reads](/docs/experiments/runtime-storage-and-serving/serving-capacity-with-module-reads.md) for the version 4 ladder. The endpoint costs and the admission fit are in [Serving request cost and admission curves](/docs/experiments/runtime-storage-and-serving/serving-request-cost-and-admission.md). The maintained tooling, its configuration keys and its commands are described in [Serving load measurement](/docs/testing/load-measurement.md).

## What the method covers

The workload is one versioned definition of the course pool, the two user classes, their fixed operation cycles, the pause after each response and the user ladder. A change to any of those starts a different baseline, and every result records the workload version it used.

Two measurements read it. The capacity levels drive the workload from a load client against a disposable stack and report throughput, latency, refusals, component core-seconds and memory per level. The per-operation cost matrix sends one request at a time against a fresh supervisor and reports the core-seconds of each request shape.

The method does not cover browser rendering, interaction or a user study. It measures HTTP service under a synthetic client, and a client wall time is not a user-perceived time. The user counts are virtual users, not people, and the workload does not replay traffic observed in use.

## The load workload

The workload is version 4, with seed 20261030 and English as its display language. It holds the course pool, the module pool, the two user classes, the two cycles, the capacity section and the matrix section.

The seed fixes the pools and every simulated user's random stream, so the same seed and dataset produce the same pools and the same request sequence on every stack. [Serving capacity with module reads](/docs/experiments/runtime-storage-and-serving/serving-capacity-with-module-reads.md) ran version 4. [Serving capacity](/docs/experiments/runtime-storage-and-serving/serving-capacity.md) ran version 3, which holds the same seed, display language and 500-course pool, with a 5 to 20 second pause and cycles of 44 operations.

### The course pool

The pool holds the 500 lowest ranks of SHA-256 of `<seed>:<group_id>` among all courses whose version with the greatest created time carries a code and an English or Finnish title. The ranks are sorted by group identity. Every pool course resolves to a code and at least one title.

A search query is a pool course's full English title, its Finnish title when no English title exists, or its code. A graph target and a comparison course are drawn from the pool or from the user's basis. The pool fixes which courses the workload uses as queries, targets and bases. It does not limit which courses the server reads.

### The module pool

Version 4 adds a pool of 500 modules. The pool holds the 500 lowest ranks of SHA-256 of `<seed>:<group_id>` among module groups whose build-year root has a projected structure and at least one member course, sorted by group identity.

A module search query is a pool module's full English title, its Finnish title when no English title exists, or its code. A code module search draws from the pool modules that carry a code.

The tooling reads each module's code, displayed titles, selected version and prepared member course list from the measured stack's built study-fragment file. Projecting nested modules at the build year instead would have changed six of the 500 lists.

### Light and heavy users

| Setting | Light user | Heavy user |
|---|---|---|
| Starting basis | 10 to 20 pool courses | 50 to 100 pool courses |
| Inference on requests | off | on for every prerequisite, next-course and prerequisites-covered request, and a recommendation and a recommended-modules request carry no `include_inferred` field |
| Activity scope of a scope-aware request | active only | active only with probability 0.8, including inactive courses with probability 0.2 |
| Study roots per study request | 1 | 20 |
| Custom basis maximum | 30 pool courses | 150 pool courses |

A scope-aware request is a prerequisite, recommendation, recommended-modules, next-course, prerequisites-covered, search or module-search request, and a module course list request takes no scope setting. The light class therefore sends official prerequisites and active-only reads.

The heavy class sends inferred prerequisites, next-course and prerequisites-covered reads, and one scope-aware read in five that includes inactive courses. The October version 3 levels enabled inference on every prerequisite, recommendation and next-course request.

Both classes draw the add chance and the remove chance independently before every request, each 0.1. The starting range is not a bound on the evolving basis, so a user's basis grows or shrinks past it. A graph target or a comparison course comes from the current basis with probability 0.5 and from the pool otherwise.

A Discover request is a recommendation, recommended-modules or next-course request. One in four Discover requests draws a custom basis, a chance of 0.25 in `users.custom_basis_probability`. The basis is one pool course, one pool module or a random list of one to the class maximum of 30 course identities for a light user and 150 for a heavy user.

A module basis sends its module course list request immediately and holds the complete Discover request for the next iteration, after the next pause. The extra module course list request is counted on top of the cycle's one.

After each response each user waits a pause drawn uniformly from 5 to 18 seconds from its own seeded stream. The October version 3 levels used a pause of 5 to 20 seconds.

### One simulated user

One user number seeds one random stream from the workload seed. The stream draws the size of the starting basis from the class range and a partial shuffle of the 500 pool indices, then every later choice of that user.

Each user starts at `(user number × 7) mod cycle length` and advances one operation per iteration. One virtual user holds one simulated user's state, so no arrival-rate executor hands iterations to arbitrary users. Users one to n of a level hold the same seeds and request sequences as users one to n of the previous level.

An iteration draws the add chance, the remove chance, the operation's own choices and finally the pause. The pause is the last draw, so it adds one value to the stream without shifting any request draw.

```text
const userNumber = exec.vu.idInTest;
const className = classForUser(profileName, userNumber);
if (
  currentUser === null
  || currentUser.number !== userNumber
  || currentUser.profileName !== profileName
) {
  const rng = mulberry32(hash32(workload.seed, userNumber));
  const cycle = workload.cycles[className];
  currentUser = {
    number: userNumber,
    profileName,
    className,
    rng,
    basis: initialBasis(rng, className),
    cursor: (userNumber * 7) % cycle.length,
  };
}
const rng = currentUser.rng;
if (rng() < workload.users.add_probability) {
  addCourse(currentUser, rng);
}
if (rng() < workload.users.remove_probability) {
  removeCourse(currentUser, rng);
}
const cycle = workload.cycles[currentUser.className];
const operation = cycle[currentUser.cursor % cycle.length];
currentUser.cursor += 1;
send(currentUser, requestFor(operation, currentUser, rng));
// The pause is the iteration's last draw, so it adds one value to the stream without shifting
// any request draw.
sleep(pauseMin + rng() * (pauseMax - pauseMin));
```

The snippet states the order of one iteration. The add and remove draws come first, the operation's own choices follow inside the request, and the pause is drawn last.

### The version 3 cycles

Each class has one fixed interleaved order of operations, and both cycles hold 44 operations.

| Operation | Light cycle | Heavy cycle |
|---|---:|---:|
| Title search | 12 | 10 |
| Code search | 12 | 10 |
| Study structure | 10 | 10 |
| Prerequisite drawing | 5 | 7 |
| Comparison | 3 | 3 |
| Recommendation | 1 | 2 |
| Next courses | 1 | 2 |
| Total | 44 | 44 |

The heavy cycle differs from the light cycle in these ways:

- two fewer title searches
- two fewer code searches
- two more prerequisite drawings
- one more recommendation
- one more next-course request

Every heavy prerequisite, recommendation and next-course request enables inference. No light request therefore carries inferred prerequisites.

The chart plots the operation counts of the two version 3 cycles.

![Operations in one light cycle and one heavy cycle of the version 3 workload. The light cycle holds more searches, and the heavy cycle holds more prerequisite, recommendation and next-course requests.](/docs/charts/serving-load-operation-mix.svg)

In both workloads the order is fixed rather than drawn. A non-search operation follows a search except at a few adjacent pairs, so no run of three non-search operations occurs in either cycle.

### The version 4 cycles

Both version 4 cycles hold 58 operations and add module title search, module code search, module course list, recommended modules and prerequisites covered. [Serving capacity with module reads](/docs/experiments/runtime-storage-and-serving/serving-capacity-with-module-reads.md#the-two-cycles) states the count of each operation in both cycles and the five added operation labels.

The light cycle holds more title and code searches. The heavy cycle holds more prerequisite drawings, recommendations, recommended modules and next-course requests. Each user starts at the cycle position `(user number × 7) mod 58` and advances one operation per iteration.

## The measured stack

The stack is the product's supervisor, its front router and four [worker processes](/docs/reference/glossary.md#administration). The measurement database and the embedding provider are containers beside them. Every host in the configuration is a loopback address, so a measurement never binds a public interface.

The load client is a separate machine running k6 v2.3.0, and one virtual user holds one simulated user at a constant user count. In the version 4 run the server opened one reverse forward to the load client's loopback port, and every client command sent requests to that local port. The October version 3 levels ran with the load client reaching the stack through one forwarded connection to the stack's loopback port.

The client opens one connection per request. The pause between requests exceeds the server's keep-alive timeout, and a reused idle connection fails with EOF, so a kept-alive connection would measure a transport failure rather than a served request.

The database is disposable. The embedding provider is isolated on its own loopback port, so a measurement shares it with no other process.

A capacity combination holds one stack for the whole profile, and a fresh stack and one fixed warm-up precede each profile. The cost matrix starts a fresh supervisor and a fresh cgroup pair for its run, so no worker's retained cache or admission state carries into a measurement.

The supervisor starts the front router as a child process and forks the four worker processes. The supervisor and every descendant sit in one cgroup pair that the launcher creates for the run. The database and the embedding provider have their own container cgroups.

The counter sampler writes the three cumulative CPU counters every 0.25 seconds. Every 5 seconds it also writes the web cgroup's memory counters and each web process's resident size. That separates anonymous growth from file cache and attributes it to a process. Each of the three component counters is read from its own cgroup over a request or a level.

The diagram shows the two sides of one measurement and the counters read from each component.

![One load client reaches a disposable stack through a single local forward. The web cgroup holds the supervisor, the front router the supervisor starts and the four worker processes it forks, while the database and the embedding provider sit in separate container cgroups, and a counter sampler reads all three component counters.](/docs/diagrams/serving-load-setup.svg)

The server is a four-core aarch64 machine, one of the machines in the [experiments hardware](/docs/experiments/README.md#the-hardware) section. The caps below are the limits the measured stack ran under, converted to GB here.

| Bound | Limit | In GB | Component |
|---|---|---|---|
| Web memory cap | 4,294,967,296 bytes | 4.295 GB | the run's web cgroup |
| Database memory and memory plus swap | 4,294,967,296 bytes | 4.295 GB | the measurement database |
| Database shared buffers | 1 GB | 1 GB | the measurement database |
| Embedding memory | 1,572,864,000 bytes | 1.573 GB | the embedding provider |

The web cap bounds the cgroup that holds the supervisor, the front router and the four worker processes. The database limits bound the database container, and the embedding limit bounds the embedding provider container.

The October capacity levels ran on builds without `WEB_MALLOC_ARENA_MAX`, and the version 4 levels ran with `WEB_MALLOC_ARENA_MAX = 2`. A level's memory therefore describes the cap it ran under.

## The capacity levels

One ladder serves both profiles and every stack: 10, 20, 40, 60, 80, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000 and 3000 total users. Each level is one client invocation at a constant user count.

A level runs for 300 seconds from its first request, and the client waits up to 30 seconds for an in-flight request. The first 30 seconds is the settle window and the remaining 270 seconds is the measured window. A request that completes during the drain after the level is outside every window.

The `light_only` profile makes every user light. The `mixed` profile makes every user whose number is a multiple of 10 heavy, so a level of 10 or more users holds 90 percent light users and at least one heavy user.

### The stop rule

The stop rule ends a combination after the first level whose light successful requests per second in the measured window rise less than 10 percent over the previous level, or fall. Heavy refusals and heavy latency never stop a combination.

The ladder is not a cap. A larger coarse level joins the ladder when light throughput continues to rise at the largest level, and a combination that reached the largest level without a stop has no measured ceiling.

### Successful requests, refusals and transport failures

The client expects status 200 and status 429. A 429 is an admission refusal. A request that receives no server response records status 0 and counts as a client transport failure.

The three outcomes are reported apart, and successful latency never mixes with refused latency. One threshold fails a run on any other status.

A rate counts successful requests only. The refusal count, its rate and its latency are reported beside it. The connection burst at the start of a high level can be refused by the forward, and those failures fall in the settle window.

## The per-operation cost matrix

The matrix starts a fresh supervisor and sends one request at a time against that stack, so the core-seconds of a call are not shared with another request. It sends the workload's warm-up bodies first, then each case.

The matrix covers the catalogue plain and compressed, the feature read, five graph targets, one comparison pair and three study-structure bodies. It also covers search in four query and scope combinations, and recommendations and next courses at bases from 3 to 499 in both activity scopes. Every prerequisite, recommendation and next-course case is sent in an official form and an inference-enabled form at the same target, basis and activity scope. The graph bodies use 30 historical course codes as their selection.

A cached case takes a number of genuine misses on distinct request bodies of the same shape, then a number of samples on the first body.

| Run | Warm-up | Per-case warm-up | Distinct misses per point | Samples per point |
|---|---|---|---|---|
| Matched matrix | the warm-up bodies, one sample each | none | 3 | 3 |
| Matrix behind the applied admission fit | the warm-up bodies, one sample each | none | 10 | 3 |

Every cached case takes the miss count of its run. In the matrix behind the applied admission fit every class of the admission curve takes 10 distinct misses, and in the matched matrix every class takes three.

A miss is a different body of the same shape and not the same query sent again. A recommendation or next-course miss takes a distinct pool offset of the same basis size, and a search miss takes a distinct pool course.

Both runs read the same case set and pool, so a point keeps the route, scope and basis size or target that its case defines. Each run draws its own distinct bodies around them.

A body whose cache key the run already requested is skipped, and the run-level key set starts with the warm-up bodies, because those populate the same caches. A full-pool basis is one canonical request, so the largest measured basis is 499.

Every miss sample is a genuine miss, verified from a cache event log that a measurement wrapper writes from inside the measured web cgroup. A cached case that produces no event fails the run.

A search case without a cache sends one distinct pool query per sample, and every other case without a cache sends the configured number of warm samples. Any status other than 200 stops the run with the case label, the status and the start of the response body.

A matrix cost is the shared cost metric read around one call.

The matrix also records each graph target's drawing element count and solver piece count beside its cost, and the largest graph target's elapsed cost.

### What the fit reads

The fit reads the result's fit inputs. Each input is one measured case that carries an admission class, an explicit inference flag and a basis size. It also carries the mean, median and range of its total core-seconds, its sample count, its median elapsed time and its result count.

Inference is not an admission dimension. An inference-enabled recommendation, next-course or graph case therefore carries the same class as the official request at that route and scope. The fit uses the inference-enabled rows of a recommendation or next-course class, because the capacity workload enables inference on its heavy requests.

Each curve point is the mean over the distinct misses of one request shape, and it reports its minimum, maximum and sample count. A point over several distinct bodies therefore reports a range.

## How the load numbers are read

A rate is successful requests per second in the measured window. It is not the offered rate, because a client that waits on a response or a connection completes fewer requests than it attempts.

The settle window is excluded from a steady level because it holds the client start and the burst of new connections.

A percentile carries the count it rests on. A level that completes few heavy calls does not support a heavy tail, and a p50 over one call is that call.

The per-class core-seconds in a level result are an apportionment of the component counters over overlapping requests, and [Serving load measurement](/docs/testing/load-measurement.md#the-summarizer-result) states that method. A per-class share describes a run's share of the measured CPU, not one request's cost.

A matrix cost is a serial cost. A load level sends overlapping requests, so its measured CPU is not the sum of the matrix costs.

A rate from one profile is not a rate for another profile, and a rate from one stack is not a rate for another stack. The rates and costs describe the measured four-core aarch64 stack, and they are not a capacity rating for another machine.
