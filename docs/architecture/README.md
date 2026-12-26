# Architecture

course-explorer serves the app from a read-only request path and prepares its course data along a separate preparation path.

Read [System context](/docs/architecture/system-context.md) first for the parts of the system and the two paths between them. Then read [System boundaries](/docs/architecture/boundaries.md) for the enforced separations and feature switches. [Invariants and their enforcement](/docs/architecture/invariants.md) names the module and tests behind each rule, and [Native libraries](/docs/architecture/native-libraries.md) states the compiled libraries the request path loads.

## The request path and the preparation path

The request path serves readers only. A read starts in the browser app and ends in the web server. The web server runs one front router and its worker processes, which serve the browser app's documents and a fixed set of read routes over the prepared data. Nothing on this path writes authoritative catalogue or user data, starts a stage, or reaches the worker. [System context](/docs/architecture/system-context.md#the-request-path) states the front router, the worker processes and the fixed route set, and [System boundaries](/docs/architecture/boundaries.md#a-read-only-catalogue-web-server) states what the serving package imports and refuses.

The figure follows the preparation path and the request path.

![The public curriculum source feeds the four preparation stages, and the administration console and command above them run those stages. Ingestion, embedding and the copy the worker returns write the Working dataset, which copies to Selected, and Selected builds the serving artifacts the web server opens for the browser app and its local study plan. The web server embeds a query through the embedding service and stores a feedback submission in the feedback store, which the sender publishes from.](/docs/diagrams/architecture-overview.svg)

The request path makes three kinds of write, and none of them is authoritative catalogue or user data. One ASGI middleware in the router appends one request record per request to the site's own usage file. The router holds its transient admission counters and feedback allowance in process memory, as [System boundaries](/docs/architecture/boundaries.md) states. An admitted feedback submission is retained in the separate feedback application store by its owning service.

Every read enforces the site's three feature switches. [System boundaries](/docs/architecture/boundaries.md#feature-switches) states what each switch removes from the reads and the tabs. The feature read reports that triple to the browser together with the identity of the dataset the server resolved. Every cached read reports the same identity, so a restarted web server changes it, and a tab clears its held values when it reads another one. The supervisor resolves the Selected pointer once at startup, so a switched dataset reaches the browser through that restart.

The browser holds three local stores above the tab panes, all scoped to that serving identity.

- One bounded memory cache holds successful reads. Every feature read goes through it: search, comparison, discovery, course summaries, the prerequisite graph, the route result, the full official catalogue and the study structures. A pane remount or a repeated request therefore shows the held value without a request.
- An IndexedDB store holds study structures. The store keys each study structure by its serving identity, canonical root and exact per-profile version selection. A reload therefore renders the held structure reports before any request.
- A version-2 storage envelope holds the three Discover lists, scoped to the same serving identity. A reload renders them before any request too.

The discovery envelope holds four reports per list. It discards an entry older than 30 days, clears itself on another dataset identity or envelope version, and evicts its least recently used entries above 2 MB.

The full official catalogue is the one list every narrowing box filters in the browser. It holds the canonical course or module identity, code, FI and EN names, credits and the course activity flag. For each module group it holds every stored version's kind, exact version identity, validity bounds, curriculum-period memberships and `selected_by_policy`, the policy versions first. It never holds teaching text, descriptions or prerequisites.

The browser applies the official substring matching and ordering to that list, so a keystroke sends no request. The catalogue and the batched structure read are server-backed owners like the other feature reads, and the narrowing filter is a second client operation beside the route calculation.

The preparation path starts at the administration command and runs outside the request path. Its four stages fill the data that the reads consume.

- Ingestion captures the public curriculum source, validates the capture, and writes official courses, modules, versions, and rules.
- Embedding writes the teaching-text chunks and their vectors.
- Translation writes translated teaching text beside the official text.
- Inference writes inferred prerequisites and equivalence groups.

Ingestion and embedding run on the machine that runs the administration command. Translation and inference run on the worker.

The two paths meet at three shared artifacts.

- The PostgreSQL database with pgvector holds the Selected and Working datasets. The stages write Working, and the web server reads Selected.
- The separate feedback application store holds anonymous feedback submissions that the web server writes through the feedback service.
- The usage file under `data/usage/requests` holds request records. The front router appends one request record per request, and the administration command's usage report reads and prunes it.

The usage record and the front router's transient admission counters and feedback allowance are the serving path's own writes. No administration surface reads the transient state.

[System context](/docs/architecture/system-context.md) describes the parts of the system, what each part does, and the settings that decide which database a process reads.

## The three surfaces

The course-exploration app reads through its web server. An operator uses two further surfaces.

- The operator command surface is the numbered operator menu or one machine command of `scripts/admin.py`.
- The separate administration surface holds an [Administration console](/docs/operations/admin-console/README.md) and an [Administration backend](/docs/backend/interfaces/admin-backend.md), with its own frontend, its own configuration and its own process.

Both operator surfaces reach the same owners. The menu and the machine command delegate once to the administration dispatcher over the stage and dataset services. The Administration console runs those same fixed commands and returns their reports. It therefore owns no second service path and no second controller.

The Administration backend authenticates its operator in `src/course_explorer_admin_web/`. One process binds the configured loopback address and admits each request through one admission middleware. It serves the three authentication routes, the built console shell and its built assets. It holds its sessions in memory. Its failed-attempt count, lock and command log are on disk. It runs the fixed administration commands over the owners the menu uses.

Its console is a separate React application built from `admin-web/`. Its six tabs are Dashboard, Data preparation, Inference, Logs, Settings and Feedback. They sit over the fixed feature routes, with the dataset roles panel inside Settings.

The static shell and asset reads are the one anonymous exception. They are checked after the lock and the exact site and before any cookie is read, so they create no session. The `GET /auth/session` read reuses the session of its cookie or creates a fresh anonymous session within the [server-wide creation limit](/docs/operations/admin-console/access-and-records.md#the-anonymous-session-creation-limit), and a spent limit answers `429`. [Console access and records](/docs/operations/admin-console/access-and-records.md) states the admission order, the sessions, the lock and both records.

A copy runs from `docker-compose.yml` as one instance stack. `scripts/self-host.sh` is the host bootstrap: it prepares the shared directory, builds the site and administration images from `docker/server/Dockerfile` and starts that stack. A domain-mode site also runs the machine-wide site proxy, one Compose project that terminates HTTPS for every published site and forwards each request to that site's loopback port.

The enforced assertions in this area cover the course-exploration web package and the Administration backend. [System boundaries](/docs/architecture/boundaries.md) states that separation, [Administration backend](/docs/backend/interfaces/admin-backend.md) describes the package, [Administration console code](/docs/frontend/admin-console.md) describes the separate build, and [Operations](/docs/operations/README.md) describes the operator's access to both surfaces.

## One behavior behind every surface

A read in the browser and the equivalent machine command reach the same command function, so neither surface restates the behavior of the other.

- Search is one function that both the search route and the search script call.
- The prerequisite graph read is one function that the graph route and the graph script call.
- The machine route command compiles the same solver structure and runs the shared TypeScript solver through Node.

The browser app calculates a route from the graph report in a background worker, without another server request. A web route validates its inputs and returns the report of the command. A machine adapter parses its arguments and delegates once. One implementation therefore answers the browser app and the machine commands alike.

The execution contract holds one invariant, one placement rule and one report shape. Every product feature is callable from the command line, and the surfaces share one behavior implementation rather than duplicate domain logic.

The minimum route is one TypeScript solver. The browser app runs it in a background worker from the solver structure of the prerequisite graph report, so a route's CPU work uses the browser instead of server capacity. The machine route command runs that same solver through Node.

The prerequisite graph report carries a solver structure and a display structure.

- The solver structure holds each identical calculation piece once. Its uses and source facts record every occurrence and its provenance.
- The display structure holds the drawn nodes and connections.

A calculation support and a drawn box carry different identities, `s:<owner>:p:<piece>` and `s:<owner>:d:<fingerprint>`. The report's support bindings connect each support to the drawn node identities and markable box identities it stands for. A route answer names those drawn identities in `selected_nodes` and in each course's `node_ids`, so the browser lights the drawing from them directly.

Courses share globally in the drawing. An AND or OR box and every other non-course node share only inside one course's own subtree, so two courses that each require the same `A AND B` keep their own box over the shared course nodes. The undrawn solver structure may share identical pieces globally without losing any occurrence or multiplicity.

The prerequisite command's report carries the solver structure. The web route adds the serving dataset identity, the configured allocation limit and the configured assumed course credits beside it. The browser worker reads the solver structure, the identity, the limit and the assumed credit value from that one response. The machine route command compiles its own solver structure through the shared command owner and reads the same configured limit and assumed credit value from `config/search.toml`, so it consumes no web report and no web-only metadata.

## Course state in the browser

The browser holds every profile, and the web server stores none. The selected and completed courses, the exclusions and the app language belong to a profile in the browser state, which the browser holds in local storage. A profile holds the settings of each tab as well, so switching the profile rebuilds every tab from the state of the chosen profile. The open tab belongs to the browser tab that shows it.

The selected and completed courses reach the web server only as request inputs. A read that needs courses accepts the canonical course identities and the toggles the browser sends. A course carries one canonical identity, so a selection made in one tab counts the same in every other tab and in every request.

## Official data and inferred data

Official data is what the ingestion stage writes from the public curriculum source. Inferred prerequisites and equivalence groups are stored in their own tables with their own coverage state. The inference stage writes inferred output without modifying an official row. The inferred store refuses an expression whose nodes do not all carry inferred origin, so a derived claim cannot appear as an official statement.

A translation is stored beside the text it was made from and does not replace it. Official text takes precedence. A translation whose recorded source text differs from the official text is stale, reported, and left out of the effective text.

The inference stage runs language models on the worker. The web server holds no model credential and no worker connection value.

## Where the separations are enforced

The separations on this page are structural, and each one is enforced in code.

- [System boundaries](/docs/architecture/boundaries.md) describes the read-only web surface, the browser-held state, the split between official and inferred data, inference on local models on the worker, configuration ownership, the single schema and format, and the administration boundary.
- [Invariants and their enforcement](/docs/architecture/invariants.md) names the module that owns each rule and the tests that cover it.
- [Native libraries](/docs/architecture/native-libraries.md) states the three compiled libraries the request path loads, their container build and the libraries the images carry.
