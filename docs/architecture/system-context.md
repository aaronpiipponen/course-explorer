# System context

course-explorer serves an official course catalogue to a browser app and to a signed-in administration console, while an administration command prepares that data on a separate path.

## The parts

The system has 12 parts.

| Part | What it does |
|---|---|
| Browser app | Shows the course tools, holds every profile in the browser state and sends every request to the site's configured address. |
| Machine-wide site proxy | Terminates HTTPS for every published site on the host and forwards each request to that site's loopback port. |
| Web server, in the site container | Serves the built browser app and answers the read API. |
| Database | Holds the Selected and Working datasets in PostgreSQL with pgvector: the courses, modules, teaching text, vectors and inferred prerequisites that the app and the stages read. |
| Embedding service | Turns text into vectors with a pinned embedding model, in its own container. |
| Curriculum source | Publishes the course and module data that the ingestion stage captures. |
| Administration command | Gives the operator one entry point, with a numbered operator menu and the four stages. |
| Worker | Runs the translation and inference stages on its own copy of the Working dataset. |
| Administration console | Gives a signed-in operator a browser application with six tabs, and the dataset roles panel inside Settings. |
| Administration backend, in the administration container | Serves the console on loopback, admits each request and runs its fixed commands through the administration command. |
| Feedback application store | Holds the feedback submissions with their attachment metadata, publication choice and publication outcome, in a PostgreSQL database apart from every curriculum dataset. |
| Feedback sender | Runs on a schedule, publishes at most one opted-in submission per activation to the configured GitHub repository and records the outcome in the feedback store. |

Most of these parts run together as the instance stack, one Compose project named for the instance key. Every site's stack holds the database, the embedding service, the site container and the administration container. A site that publishes feedback adds the feedback sender, and a site whose worker is on the same machine adds the `worker` container. Otherwise the worker is a separate machine reached over SSH.

The site proxy is a separate Compose project on the host with one Caddy container. Only a domain-mode site uses it. A local-mode site answers at the site container's loopback port.

The parts connect along two paths and one command boundary.

- The request path runs from the browser app through the machine-wide site proxy and the web server to the database and the embedding service. A local-mode site runs the same path from the browser app to the web server alone.
- The preparation path runs from the administration command through the four stages to the same database.
- An admitted feedback submission travels from the feedback page through the web server to the feedback application store. The feedback sender publishes from that store.
- The administration surface reaches the preparation work through the fixed `scripts/admin.py` commands that the Administration backend runs through the administration command.

![The browser app sends each site request to the web server, and a dashed path shows the request passing through the machine-wide site proxy in domain mode, with the read-only side drawn as an accent frame around the browser app and the web server, and the machine-wide site proxy beside the frame. The web server reads the Selected dataset from the PostgreSQL database with pgvector, embeds query text through the embedding service and writes each submission to the feedback application store, and the feedback sender publishes from that store. The administration console and the administration backend form the administration surface, and the administration backend runs fixed commands through the administration command, which captures the public curriculum source, writes the Working dataset and hands a copy to the worker on a separate host or in the same-machine container.](/docs/diagrams/system-context.svg)

The figure draws the machine-wide site proxy path dashed and names it Domain mode in the legend.

## The request path

The request path serves readers only. A request starts in the browser app and ends in the web server. The web server runs one front router on the configured loopback port and the configured worker processes on ephemeral loopback ports.

The router forwards every request to the worker processes. They serve the browser app's documents at their own addresses, the two discovery files and its compiled assets. They also answer thirteen dataset reads, ten of them command reads and three retained-body catalogue reads, plus one feature read under `/api/`, the current feedback definition and one anonymous feedback submission. Nothing on this path writes authoritative catalogue or user data, starts a stage, or reaches the worker.

One middleware in the router appends one request record per request to the site's own usage file. The router holds its transient admission counters, activity timestamps, tickets, graph costs and feedback allowance in process memory. An admitted feedback submission is retained in the separate feedback application store by its owning service. None of these writes is catalogue or user data.

The reads enforce the site's three feature switches. [System boundaries](/docs/architecture/boundaries.md#feature-switches) states what each switch removes from the reads and the tabs. The feature read reports that triple and the identity of the resolved dataset to the browser. Every cached read reports the same identity, and it is the freshness boundary of the browser's in-memory read cache.

A restarted feature web server changes the identity. A Selected pointer change reaches the site through the restart procedure that [Operations](/docs/operations/README.md#derived-files-served-data-and-the-web-restart) states, because the supervisor resolves the lookup projection and creates the shared caches before it forks the workers.

A worker respawn inherits the supervisor's settings bundle, opened set, lookup projection and shared cache regions. It opens nothing, so a dataset change replaces the whole supervisor. An idle tab discovers neither change until an uncached read. An in-place change to served data requires a restart, then an uncached read or a reload.

A request reads the Selected dataset through the connection values in the database subsystem file, `config/database.toml`. A semantic search also embeds the query text through the embedding service, reached at `EMBEDDING_HOST` and `EMBEDDING_PORT` in the search subsystem file, `config/search.toml`, and measures that vector against the stored vectors.

The minimum route is calculated in the browser. The graph response carries the solver structure, and the web route adds the serving dataset identity, the configured allocation limit and the configured assumed course credits beside the report. The browser runs the shared TypeScript solver in a background worker for an explicit calculation. The machine route command runs that same solver through Node outside the request path, so the serving process starts no solver and exposes no route endpoint.

The narrowing boxes filter one cached full official catalogue in the browser. The catalogue carries canonical identity, code, FI and EN names, nullable credits and the activity flag for each course. For each module group that has a stored version, it carries every stored version with its `source_version_id`, `module_type`, code, FI and EN names, `validity_start`, `validity_end`, `selected_by_policy` and curriculum periods, the policy versions first. It carries no teaching text, description or prerequisite. The matching and ordering port the official substring rule, so typing sends no narrowing request.

The web server holds no value that reaches the preparation work. The reads it exposes are listed in [Web API](/docs/backend/interfaces/web-api.md), and [System boundaries](/docs/architecture/boundaries.md) describes that separation.

## The preparation path

The preparation path runs outside the request path and builds the data the app reads. It starts at the administration command, which an operator runs as the operator menu or as one machine command, and it works on the Working dataset through the stages. The ingestion stage captures the public curriculum source, validates the capture, and normalizes it into official courses, modules, versions, and rules. The stages then add the derived data the app reads.

The two local stages run on the machine that runs the administration command. Ingestion writes official data, and embedding writes the chunks and the vectors of the teaching text of each representative version.

The two remote stages run on the worker. The administration command prepares a worker session and hands the worker its own copy of the Working dataset. The finished copy returns as a whole, is verified, and becomes Working again. Selected serves the site throughout. A same-machine worker runs those helpers in the instance's worker container, and the server and the container share the checkout, the session directory and the database service. [Stage lifecycle](/docs/operations/stage-lifecycle.md) describes the actions and [Worker sessions](/docs/operations/worker-sessions.md) describes the round trip.

## The administration surface

The administration surface is a deployment's separate operator interface, with its own frontend, its own backend package, its own configuration and its own serving process. It reaches the system through the fixed `scripts/admin.py` commands alone, with validated parameters and no shell or free-form command text. It therefore owns no direct connection to the database, no second controller over the four stages and no path to the worker beyond the command it runs. Its reads and actions return the report of the command.

The backend package `src/course_explorer_admin_web/` serves that surface. One process binds the loopback address and port of `config/admin_web.toml` and answers the three authentication routes under `/auth/`.

Before any route, an admission middleware checks the durable lock, the exact Host and Origin, the CSRF token of a state-changing method and the session rule of the address. The built shell and its built assets are the one read-only exception to the session requirement. `GET /auth/session` reuses a live session or creates an anonymous one within the [server-wide creation limit](/docs/operations/admin-console/access-and-records.md#the-anonymous-session-creation-limit). While the limit is spent, that route answers `429`.

The sessions live in that process's memory, and the failed-attempt count, the lock and the command log are files under `data/admin-web/`. The course-exploration web server holds no administration route, no administration file and no worker connection value. [Console access and records](/docs/operations/admin-console/access-and-records.md) states the admission order and both records.

The subjects of this page are the course request and preparation paths, the feedback application store and the feedback sender, and the administration surface, within the instance stack and beside the machine-wide site proxy. [System boundaries](/docs/architecture/boundaries.md) states the administration boundary, and [Operations](/docs/operations/README.md) describes the operator's access to both surfaces.

## Where each stage runs

The four stages split between the local machine and the worker.

| Stage | Kind | Runs on | Fills |
|---|---|---|---|
| Ingestion | Local | The machine that runs the administration command | Official courses, modules, versions, and prerequisite rules |
| Embedding | Local | The same machine | Teaching-text chunks and their vectors |
| Translation | Remote | The worker | Translated teaching text beside the official text |
| Inference | Remote | The worker | Inferred prerequisites and equivalence groups |

A local stage reads and writes the Working dataset in place. A remote stage works on a copy and returns it, so Working changes as one whole at the dataset return.

## How the parts are configured

The dataset pointers choose what the site serves and what the stages write. The Selected pointer under `ADMIN_STATE_ROOT` names the dataset the web server serves, and the Working pointer names the dataset the stages write. A state root with no pointer is bootstrap and serves the configured database directly. The operator reports name the role they read.

The embedding service serves the request path and the embedding stage at the same time. Its model artifact and its runtime are pinned by image digest, artifact checksum, and revision, so a query vector and a stored chunk vector come from one model.

The database passwords live in the environment file, because they change from machine to machine. The worker connection values are non-secret subsystem settings, so they live in `config/worker.toml`. The other values live in the subsystem files, including the 10 administration keys of `config/admin_web.toml`. The settings owner composes both file kinds for every settings family. [Configuration](/docs/backend/configuration.md) describes the files and the keys, and the stored shapes are described in [Data model](/docs/backend/catalogue/data-model.md). The operator's own surface is the [Operator menu](/docs/operations/operator-menu.md).
